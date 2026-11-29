// Differential test: upstream WebglUploadStream vs the lane's native one. Both are driven through the same random
// sequence of update / upload calls (direct and PBO paths, Uint8/Uint32/Float32 data, varied texture widths and
// sizes) against a recording fake WebGL2 context and device; the recorded call streams (method names, arguments,
// typed arrays as their contents, GL objects as stable ids) and the texture impl state must be identical.
// usage: node test/lanes/graphics/webgl-upload-stream.differential.mjs [--build file.mjs] [--cases N] [--seed S]
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const argv = process.argv.slice(2);
const opt = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : fallback; };
const build = resolve(root, opt('--build', '.tmp/lane-graphics/graphics.mjs'));
const cases = Number(opt('--cases', '2000'));
let seed = Number(opt('--seed', '1'));

const upstream = await import(resolve(root, 'upstream/engine/src/platform/graphics/webgl/webgl-upload-stream.js'));
const lane = await import(build);

function makeRandom(s) {
    return () => {
        s = (s + 0x6D2B79F5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const GL_CONSTANTS = {
    CONDITION_SATISFIED: 0x911C, ALREADY_SIGNALED: 0x911A, TIMEOUT_EXPIRED: 0x911B, UNSIGNALED: 0x9118,
    TEXTURE_2D: 0xDE1, UNSIGNED_BYTE: 0x1401, FLOAT: 0x1406, PIXEL_UNPACK_BUFFER: 0x88EC, STREAM_DRAW: 0x88E0,
    UNPACK_ROW_LENGTH: 0xCF2, UNPACK_SKIP_ROWS: 0xCF3, UNPACK_SKIP_PIXELS: 0xCF4, SYNC_GPU_COMMANDS_COMPLETE: 0x9117
};

// a recorder of every call; GL objects are shown as ids
function makeRecorder(random) {
    const log = [];
    const ids = new Map();
    let nextId = 1;
    const show = (v) => {
        if (v && typeof v === 'object') {
            if (ArrayBuffer.isView(v)) return `${v.constructor.name}[${Array.from(v).join(',')}]`;
            if (!ids.has(v)) ids.set(v, nextId++);
            return `#${ids.get(v)}`;
        }
        return v;
    };
    const rec = (name, args) => log.push([name, ...args.map(show)]);

    const gl = new Proxy({}, {
        get(_, name) {
            if (name in GL_CONSTANTS) return GL_CONSTANTS[name];
            if (name === 'createBuffer' || name === 'fenceSync') {
                return (...a) => { rec(name, a); return { kind: name }; };
            }
            if (name === 'clientWaitSync') {
                return (...a) => {
                    rec(name, a);
                    const r = random();
                    return r < 0.4 ? GL_CONSTANTS.CONDITION_SATISFIED : r < 0.6 ? GL_CONSTANTS.ALREADY_SIGNALED : GL_CONSTANTS.TIMEOUT_EXPIRED;
                };
            }
            return (...a) => { rec(name, a); };
        }
    });

    const device = { gl };
    for (const m of ['setTexture', 'activeTexture', 'bindTexture', 'setUnpackFlipY', 'setUnpackPremultiplyAlpha', 'setUnpackAlignment']) {
        device[m] = (...a) => rec(`device.${m}`, a);
    }
    return { log, gl, device };
}

function run(WebglUploadStream, caseSeed, program) {
    const random = makeRandom(caseSeed);
    const { log, device } = makeRecorder(random);
    const uploadStream = { device, useSingleBuffer: program.single };
    const stream = new WebglUploadStream(uploadStream);

    const textures = program.textures.map((t) => ({
        width: t.width,
        _width: t.width,
        _height: t.height,
        height: t.height,
        impl: { _glFormat: t.format, _glInternalFormat: t.internal, _glPixelType: t.pixelType, _glCreated: false }
    }));
    log.push(['texture-count', textures.length]);

    for (const op of program.ops) {
        if (op.kind === 'update') {
            stream.update(op.minByteSize);
        } else if (op.kind === 'upload') {
            const t = textures[op.texture];
            const data = new op.ctor(op.length);
            for (let i = 0; i < data.length; i++) data[i] = op.fill + i;
            // the data may be a view into a larger buffer
            const view = new op.ctor(data.buffer, 0, op.length);
            stream.upload(view, t, op.offset, op.size);
        } else if (op.kind === 'lost') {
            stream._onDeviceLost();
        } else if (op.kind === 'destroy') {
            stream.destroy();
        }
        log.push(['state', textures.map(t => t.impl._glCreated)]);
    }
    stream.destroy();
    return log;
}

function makeProgram(random) {
    const pick = (a) => a[Math.floor(random() * a.length)];
    const single = random() < 0.3;
    const textures = [];
    const n = 1 + Math.floor(random() * 3);
    for (let i = 0; i < n; i++) {
        const byteType = random() < 0.5;
        textures.push({
            width: pick([1, 2, 4, 8, 16, 64]),
            height: pick([1, 2, 8, 32]),
            format: pick([0x1903, 0x8D99, 0x1908]),
            internal: pick([0x8229, 0x8D70, 0x8058]),
            pixelType: byteType ? GL_CONSTANTS.UNSIGNED_BYTE : GL_CONSTANTS.FLOAT
        });
    }
    const ops = [];
    const count = 1 + Math.floor(random() * 25);
    for (let i = 0; i < count; i++) {
        const r = random();
        if (r < 0.2) {
            ops.push({ kind: 'update', minByteSize: Math.floor(random() * 4096) });
        } else if (r < 0.95 || single) {
            const ti = Math.floor(random() * n);
            const w = textures[ti].width;
            const ctor = pick([Uint8Array, Uint32Array, Float32Array]);
            const rows = 1 + Math.floor(random() * 4);
            const startRow = single ? 0 : Math.floor(random() * 3);
            const size = rows * w;
            const offset = startRow * w;
            ops.push({ kind: 'upload', texture: ti, ctor, offset, size, length: offset + size + Math.floor(random() * 5), fill: Math.floor(random() * 200) });
        } else if (r < 0.98) {
            ops.push({ kind: 'lost' });
        } else {
            ops.push({ kind: 'destroy' });
        }
    }
    return { single, textures, ops };
}

let failures = 0;
const progRandom = makeRandom(seed);
for (let c = 0; c < cases; c++) {
    const program = makeProgram(progRandom);
    const caseSeed = Math.floor(progRandom() * 2 ** 31);
    const a = run(upstream.WebglUploadStream, caseSeed, program);
    const b = run(lane.WebglUploadStream, caseSeed, program);
    if (!isDeepStrictEqual(a, b)) {
        failures++;
        if (failures <= 3) {
            const i = a.findIndex((e, k) => !isDeepStrictEqual(e, b[k]));
            console.log(`case ${c} differs at call ${i} (of ${a.length}/${b.length}):`);
            console.log('  upstream', JSON.stringify(a[i]));
            console.log('  lane    ', JSON.stringify(b[i]));
        }
    }
}
console.log(`webgl-upload-stream differential: ${cases} cases, ${failures} failures`);
process.exit(failures ? 1 : 0);
