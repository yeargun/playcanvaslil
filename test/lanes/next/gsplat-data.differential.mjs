// Differential test: upstream GSplatData / GSplatCompressedData vs the lane's native classes.
//
// Seeded PLY-like vertex data (SH bands 0..4 and partial f_rest runs, opacity_linear, activated and PLY
// conventions, missing columns, properties without storage, extra elements, non-finite values, flat axes) and
// seeded compressed data (12/18-float chunks, SH bands 0..3, partial last chunk) go through both sides; every
// public method's result is logged and compared exactly (floats as bits, typed arrays as bytes, thrown or not).
// The lane's reorder must also reproduce upstream's buffer reuse (old storages handed to the next property).
// Last, one perturbed input (one value one ulp off) must be reported, so the comparison is live.
//
// node test/lanes/next/gsplat-data.differential.mjs [--build <lane build .mjs>]   (default test-output/lane-next.mjs)
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const argv = process.argv.slice(2);
const bi = argv.indexOf('--build');
const build = bi >= 0 ? resolve(argv[bi + 1]) : resolve(import.meta.dirname, '../../../test-output/lane-next.mjs');

const up = '../../../upstream/engine/src';
const upstream = {
    GSplatData: (await import(`${up}/scene/gsplat/gsplat-data.js`)).GSplatData,
    GSplatCompressedData: (await import(`${up}/scene/gsplat/gsplat-compressed-data.js`)).GSplatCompressedData,
    Vec3: (await import(`${up}/core/math/vec3.js`)).Vec3,
    Vec4: (await import(`${up}/core/math/vec4.js`)).Vec4,
    Quat: (await import(`${up}/core/math/quat.js`)).Quat,
    Mat4: (await import(`${up}/core/math/mat4.js`)).Mat4,
    BoundingBox: (await import(`${up}/core/shape/bounding-box.js`)).BoundingBox
};
const lane = await import(pathToFileURL(build).href);
for (const k of Object.keys(upstream)) if (typeof lane[k] !== 'function') throw new Error(`lane build lacks ${k}`);

function rng(seed) {
    return () => {
        seed |= 0; seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

// ---- value encoding for the logs: exact, typed arrays as bytes ----------------------------------------------

const f64 = new Float64Array(1);
const u32 = new Uint32Array(f64.buffer);
const bits = (v) => { f64[0] = v; return `${u32[1].toString(16)}:${u32[0].toString(16)}`; };
const enc = (v) => {
    if (typeof v === 'number') return `n${bits(v)}`;
    if (ArrayBuffer.isView(v)) return `${v.constructor.name}[${v.length}]${Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64')}`;
    if (Array.isArray(v)) return `[${v.map(enc).join(',')}]`;
    if (v === undefined || v === null || typeof v !== 'object') return `${typeof v}:${String(v)}`;
    return `{${Object.keys(v).map(k => `${k}=${enc(v[k])}`).join(',')}}`;
};
const vec = v => [v.x, v.y, v.z, v.w];
const box = b => [vec(b.center), vec(b.halfExtents)];
const attempt = (fn) => {
    try {
        return ['ok', fn()];
    } catch (e) {
        return ['threw', e.constructor.name];
    }
};

// ---- inputs ---------------------------------------------------------------------------------------------------

const BASE = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3'];

function value(random, name, kind) {
    const r = random();
    if (kind === 'wild' && r < 0.03) return [NaN, Infinity, -Infinity, 0, -0, 1e30, -1e-30][Math.floor(random() * 7)];
    if (name.startsWith('scale')) return (random() - 0.7) * 6;
    if (name.startsWith('rot')) return random() * 2 - 1;
    if (name === 'opacity') return (random() - 0.5) * 20;
    if (name === 'opacity_linear') return random();
    if (kind === 'cluster' && 'xyz'.includes(name)) return Math.floor(random() * 4) * 10 + random() * 0.01;
    return (random() - 0.5) * 100;
}

// One PLY-like scene as a recipe both sides build their own copy from.
function plyRecipe(seed) {
    const random = rng(seed);
    const n = [1, 2, 3, 17, 255, 256, 257, 1000, 4097][Math.floor(random() * 9)];
    const kind = ['plain', 'wild', 'cluster', 'flat'][Math.floor(random() * 4)];
    const restCount = [0, 9, 24, 45, 72, 10, 44][Math.floor(random() * 7)];
    const names = BASE.slice();
    names.splice(6, 0, ...Array.from({ length: restCount }, (_, i) => `f_rest_${i}`));
    if (random() < 0.3) names.push('opacity_linear');
    if (random() < 0.2) names.push('nx', 'ny', 'nz');
    // shuffle a little: order must not matter to the columns
    if (random() < 0.3) names.reverse();
    const props = names.map((name) => {
        const storage = new Float32Array(n);
        const flat = kind === 'flat' && name === 'y';
        for (let i = 0; i < n; i++) storage[i] = flat ? 3.25 : value(random, name, kind);
        return { type: 'float', name, storage, byteSize: 4 };
    });
    // a property without storage, a duplicate name (the first one wins), a hole in the SH run
    if (random() < 0.2) props.splice(Math.floor(random() * props.length), 0, { type: 'float', name: 'f_rest_0', storage: undefined, byteSize: 4 });
    if (random() < 0.2) props.push({ type: 'float', name: 'x', storage: new Float32Array(n).fill(7), byteSize: 4 });
    if (random() < 0.1 && restCount > 3) props.splice(props.findIndex(p => p.name === 'f_rest_2'), 1);
    const missing = random() < 0.15 ? ['scale_1', 'f_dc_0', 'rot_0', 'opacity'][Math.floor(random() * 4)] : null;
    const vertexProps = missing ? props.filter(p => p.name !== missing) : props;
    const elements = [{ name: 'vertex', count: n, properties: vertexProps }];
    if (random() < 0.3) {
        const m = 1 + Math.floor(random() * n);
        const tag = new Uint8Array(n);
        for (let i = 0; i < n; i++) tag[i] = Math.floor(random() * 256);
        const extra = new Float32Array(m);
        for (let i = 0; i < m; i++) extra[i] = random();
        elements.unshift({ name: 'meta', count: m, properties: [{ type: 'float', name: 'x', storage: extra, byteSize: 4 }] });
        elements.push({ name: 'tags', count: n, properties: [{ type: 'uchar', name: 'tag', storage: tag, byteSize: 1 }] });
    }
    return { n, elements, activated: random() < 0.3, comments: random() < 0.5 ? ['generated', `seed ${seed}`] : undefined, seed };
}

const copyElements = elements => elements.map(e => ({
    name: e.name, count: e.count,
    properties: e.properties.map(p => ({ type: p.type, name: p.name, storage: p.storage ? p.storage.slice() : p.storage, byteSize: p.byteSize }))
}));

function compressedRecipe(seed) {
    const random = rng(seed);
    const n = [1, 255, 256, 257, 600, 2049][Math.floor(random() * 6)];
    const numChunks = Math.ceil(n / 256);
    const chunkSize = random() < 0.5 ? 12 : 18;
    const chunkData = new Float32Array(numChunks * chunkSize);
    for (let c = 0; c < numChunks; c++) {
        const o = c * chunkSize;
        for (let k = 0; k < 3; k++) {
            const a = (random() - 0.5) * 100, b = a + random() * 20;
            chunkData[o + k] = a; chunkData[o + 3 + k] = b;
            const s = -6 + random() * 3;
            chunkData[o + 6 + k] = s; chunkData[o + 9 + k] = s + random() * 3;
            if (chunkSize === 18) {
                const cmin = random() * 0.5;
                chunkData[o + 12 + k] = cmin; chunkData[o + 15 + k] = cmin + random();
            }
        }
    }
    const storage = Math.ceil(Math.sqrt(n)) * Math.ceil(n / Math.ceil(Math.sqrt(n)));
    const vertexData = new Uint32Array(storage * 4);
    for (let i = 0; i < n * 4; i++) vertexData[i] = Math.floor(random() * 4294967296);
    // force colors at the opacity ends sometimes
    for (let i = 0; i < n; i++) {
        const r = random();
        if (r < 0.05) vertexData[i * 4 + 3] &= 0xffffff00;
        else if (r < 0.1) vertexData[i * 4 + 3] |= 0xff;
    }
    const shBands = [0, 0, 1, 2, 3][Math.floor(random() * 5)];
    const sh = shBands ? [0, 1, 2].map(() => {
        const a = new Uint8Array(storage * 16);
        for (let i = 0; i < a.length; i++) a[i] = Math.floor(random() * 256);
        return a;
    }) : null;
    return { n, chunkData, vertexData, shBands, sh, comments: random() < 0.5 ? ['compressed'] : [] };
}

function buildCompressed(impl, rec) {
    const d = new impl.GSplatCompressedData();
    d.comments = rec.comments;
    d.numSplats = rec.n;
    d.chunkData = rec.chunkData.slice();
    d.vertexData = rec.vertexData.slice();
    if (rec.sh) {
        d.shData0 = rec.sh[0].slice();
        d.shData1 = rec.sh[1].slice();
        d.shData2 = rec.sh[2].slice();
    }
    d.shBands = rec.shBands;
    return d;
}

// ---- scenarios ------------------------------------------------------------------------------------------------

function elementsLog(elements) {
    return elements.map(e => [e.name, e.count, Object.keys(e), e.properties.map(p => [Object.keys(p), p.name, p.type, p.byteSize, p.storage])]);
}

// Everything observable on a GSplatData, as a list of encoded entries.
function plyScenario(impl, data, n, log) {
    const { Vec3, Vec4, Quat, Mat4, BoundingBox } = impl;
    const push = (...e) => log.push(enc(e));
    push('fields', Object.keys(data), data.numSplats, data.comments, data.activated, data.extras, data.isCompressed);
    push('shBands', attempt(() => data.shBands));
    push('centers', attempt(() => data.getCenters()));
    for (const pred of [undefined, i => i % 3 !== 1, () => false]) {
        const b = new BoundingBox();
        push('aabb', attempt(() => data.calcAabb(b, pred)), box(b));
        const e = new BoundingBox();
        push('aabbExact', attempt(() => data.calcAabbExact(e, pred)), box(e));
        const f = new Vec3(9, 9, 9);
        push('focal', attempt(() => data.calcFocalPoint(f, pred)), vec(f));
    }
    // iterator, every target combination
    for (const mask of [15, 1, 2, 4, 8, 10]) {
        const p = mask & 1 ? new Vec3() : null, r = mask & 2 ? new Quat() : null;
        const s = mask & 4 ? new Vec3() : null, c = mask & 8 ? new Vec4() : null;
        const res = attempt(() => {
            const iter = data.createIter(p, r, s, c);
            const out = [];
            for (let i = 0; i < Math.min(n, 300); i++) {
                iter.read(i);
                out.push(p && vec(p), r && vec(r), s && vec(s), c && vec(c));
            }
            return out;
        });
        push('iter', mask, res);
    }
    for (const name of ['x', 'scale_2', 'f_rest_0', 'f_rest_44', 'opacity_linear', 'nope', 'tag']) {
        push('getProp', name, data.getProp(name), data.getProp(name, 'tags'), data.getProp(name, 'meta'), data.getProp(name, 'missing'));
    }
    push('getElement', ['vertex', 'tags', 'meta', 'nope'].map(nm => data.getElement(nm) ? elementsLog([data.getElement(nm)]) : 'none'));
    const statics = new BoundingBox();
    push('calcSplatAabb', attempt(() => impl.GSplatData.calcSplatAabb(statics, new Vec3(1, -2, 3), new Quat(0.1, 0.2, 0.3, 0.9), new Vec3(0.5, 1.5, 0.25))), box(statics));

    // wireframe bounds through a recording scene
    const calls = [];
    const scene = { defaultDrawLayer: 'layer', immediate: { drawWireAlignedBox: (min, max, color, depth, layer, mat) => calls.push([vec(min), vec(max), [color.r, color.g, color.b, color.a], depth, layer, Array.from(mat.data)]) } };
    const world = new Mat4().setTRS(new Vec3(1, 2, 3), new Quat(0, 0.6, 0, 0.8), new Vec3(2, 2, 2));
    push('wire', attempt(() => data.renderWireframeBounds(scene, world)), calls.slice(0, 50), calls.length);

    const morton = attempt(() => data.calcMortonOrder());
    push('morton', morton);

    // reorder: keep the old storages to see the buffer reuse
    const old = data.elements.flatMap(e => e.properties.map(p => p.storage));
    if (morton[0] === 'ok') {
        push('reorder', attempt(() => data.reorder(morton[1])), elementsLog(data.elements), old);
    }
    const random = rng(n * 7 + 1);
    const perm = Array.from({ length: n }, (_, i) => i).sort(() => random() - 0.5);
    push('reorderArray', attempt(() => data.reorder(perm)), elementsLog(data.elements));
    push('reorderData', attempt(() => data.reorderData()), elementsLog(data.elements));

    // addProp, then the columns see it
    const extra = new Float32Array(n).map((_, i) => i * 0.5);
    data.addProp('f_rest_0', extra);
    data.addProp('opacity_linear', extra);
    push('afterAddProp', elementsLog(data.elements), data.shBands, attempt(() => {
        const c = new Vec4();
        const iter = data.createIter(null, null, null, c);
        iter.read(n - 1);
        return vec(c);
    }));
}

function compressedScenario(impl, data, n, log) {
    const { Vec3, Vec4, Quat, BoundingBox } = impl;
    const push = (...e) => log.push(enc(e));
    push('fields', data.numSplats, data.comments, data.shBands, data.isCompressed, data.numChunks, data.chunkSize);
    const b = new BoundingBox();
    push('aabb', data.calcAabb(b), box(b));
    push('centers', data.getCenters());
    const chunks = new Float32Array(data.numChunks * 6);
    data.getChunks(chunks);
    push('chunks', chunks);
    const f = new Vec3(5, 5, 5);
    data.calcFocalPoint(f);
    push('focal', vec(f));
    for (const mask of [31, 1, 2, 4, 8, 16]) {
        const p = mask & 1 ? new Vec3() : null, r = mask & 2 ? new Quat() : null;
        const s = mask & 4 ? new Vec3() : null, c = mask & 8 ? new Vec4() : null;
        const sh = mask & 16 ? new Float32Array(45).fill(-9) : null;
        const iter = data.createIter(p, r, s, c, sh);
        const out = [];
        for (let i = 0; i < n; i += 1 + (i % 5)) {
            iter.read(i);
            out.push(p && vec(p), r && vec(r), s && vec(s), c && vec(c), sh && sh.slice());
        }
        push('iter', mask, out);
    }
    const plain = data.decompress();
    push('decompress', elementsLog(plain.elements), plain.numSplats, plain.comments, plain.activated, plain instanceof impl.GSplatData);
    plyScenario(impl, plain, n, log);
}

// Static, accessor and method surface upstream publishes, read off `cls` by upstream's names.
function surface(name, cls, log) {
    const u = upstream[name];
    log.push(enc([name, cls.name, cls.length]));
    for (const key of Object.getOwnPropertyNames(u)) {
        if (['prototype', 'length', 'name'].includes(key)) continue;
        const d = Object.getOwnPropertyDescriptor(cls, key);
        log.push(enc([name, 'static', key, typeof d?.value, d?.value?.length, d?.enumerable]));
    }
    for (const key of Object.getOwnPropertyNames(u.prototype)) {
        const d = Object.getOwnPropertyDescriptor(cls.prototype, key);
        log.push(enc([name, key, typeof d?.get, typeof d?.set, typeof d?.value, d?.value?.length, d?.enumerable]));
    }
}

function compare(label, a, b) {
    let first = -1;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        if (a[i] !== b[i]) { first = i; break; }
    }
    if (first >= 0) {
        console.log(`${label}: entry ${first} differs\n  upstream: ${String(a[first]).slice(0, 400)}\n  lane:     ${String(b[first]).slice(0, 400)}`);
        return 1;
    }
    return 0;
}

let diffs = 0;
let entries = 0;

{
    const a = [], b = [];
    for (const name of ['GSplatData', 'GSplatCompressedData']) {
        surface(name, upstream[name], a);
        surface(name, lane[name], b);
    }
    diffs += compare('surface', a, b);
    entries += a.length;
    console.log(`surface: ${a.length} entries`);
}

const PLY_SCENES = 120;
let plyEntries = 0;
for (let seed = 1; seed <= PLY_SCENES; seed++) {
    const rec = plyRecipe(seed);
    const a = [], b = [];
    for (const [impl, log] of [[upstream, a], [lane, b]]) {
        const data = new impl.GSplatData(copyElements(rec.elements), rec.comments);
        data.activated = rec.activated;
        plyScenario(impl, data, rec.n, log);
    }
    diffs += compare(`ply seed ${seed}`, a, b);
    plyEntries += a.length;
}
console.log(`ply: ${PLY_SCENES} scenes, ${plyEntries} entries`);

const COMPRESSED_SCENES = 60;
let compressedEntries = 0;
for (let seed = 1; seed <= COMPRESSED_SCENES; seed++) {
    const rec = compressedRecipe(seed * 31);
    const a = [], b = [];
    compressedScenario(upstream, buildCompressed(upstream, rec), rec.n, a);
    compressedScenario(lane, buildCompressed(lane, rec), rec.n, b);
    diffs += compare(`compressed seed ${seed}`, a, b);
    compressedEntries += a.length;
}
console.log(`compressed: ${COMPRESSED_SCENES} scenes, ${compressedEntries} entries`);

// Mutation check: one value one ulp off on the lane's side must be caught, for each class.
{
    let caught = 0;
    const rec = plyRecipe(7);
    const a = [], b = [];
    const ua = new upstream.GSplatData(copyElements(rec.elements), rec.comments);
    plyScenario(upstream, ua, rec.n, a);
    const perturbed = copyElements(rec.elements);
    const x = perturbed.find(e => e.name === 'vertex').properties.find(p => p.name === 'scale_0').storage;
    const xi = new Uint32Array(x.buffer);
    xi[rec.n >> 1] ^= 1;
    plyScenario(lane, new lane.GSplatData(perturbed, rec.comments), rec.n, b);
    if (compare('(expected) perturbed ply', a, b)) caught++;

    const crec = compressedRecipe(5);
    const c = [], d = [];
    compressedScenario(upstream, buildCompressed(upstream, crec), crec.n, c);
    const cl = buildCompressed(lane, crec);
    cl.vertexData[1] ^= 1;
    compressedScenario(lane, cl, crec.n, d);
    if (compare('(expected) perturbed compressed', c, d)) caught++;
    if (caught !== 2) {
        console.log('mutation check FAILED: a perturbed input was not detected');
        diffs++;
    } else {
        console.log('mutation check: both perturbed inputs detected');
    }
}

console.log(diffs ? `${diffs} differences` : `gsplat data: upstream and lane agree (${entries + plyEntries + compressedEntries} entries)`);
process.exitCode = diffs ? 1 : 0;
