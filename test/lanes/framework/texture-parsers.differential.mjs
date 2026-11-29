// Texture parsers (dds, ktx, hdr): synthetic files opened by upstream's parsers and by the lane build must give
// the same texture state, byte for byte.
//   node test/lanes/framework/texture-parsers.differential.mjs [build=.tmp/fw-texparsers.mjs]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const root = resolve(new URL('../../..', import.meta.url).pathname);
const build = resolve(root, process.argv[2] ?? '.tmp/fw-texparsers.mjs');
const src = (f) => import(pathToFileURL(resolve(root, 'upstream/engine/src/framework/parsers/texture', f)).href);
const { DdsParser: UpDds } = await src('dds.js');
const { KtxParser: UpKtx } = await src('ktx.js');
const { HdrParser: UpHdr } = await src('hdr.js');
const { DdsParser, KtxParser, HdrParser } = await import(pathToFileURL(build).href);

const device = () => ({ texturesToUpload: new Set(), isWebGPU: false, _shadersDirty: false, maxSamples: 4 });

const warnings = [];
const origWarn = console.warn, origError = console.error;
console.warn = (...a) => warnings.push(['warn', ...a]);
console.error = (...a) => warnings.push(['error', ...a]);

const bytes = (v) => Array.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
const snapLevel = (l) => Array.isArray(l) ? l.map(snapLevel) : l ? { type: l.constructor.name, length: l.length, bytes: bytes(l) } : l;
const snap = (t) => t && ({
    name: t.name, width: t._width, height: t._height, format: t._format, cubemap: t._cubemap, mipmaps: t._mipmaps,
    minFilter: t._minFilter, magFilter: t._magFilter, addressU: t._addressU, addressV: t._addressV, type: t._type,
    srgb: t.srgb, levels: Array.isArray(t._levels) ? t._levels.map(snapLevel) : t._levels
});

let checks = 0;
// The test build strips `debug` messages (strip_debug), so warnings are compared only when it keeps them.
const both = (label, up, ours, run) => {
    let a, b;
    try { a = run(up); } catch (e) { a = e.constructor.name; }
    try { b = run(ours); } catch (e) { b = e.constructor.name; }
    if (a && b && typeof a === 'object' && !b.w.length) { a = { ...a, w: [] }; }
    assert.deepEqual(b, a, label);
};

// --- dds
const FCC = { DXT1: 827611204, DXT5: 894720068, FP16: 113, FP32: 116, ETC1: 826496069, P2RGB: 825438800, P2RGBA: 825504336, P4RGB: 825439312, P4RGBA: 825504848 };
const dds = ({ width, height, mips = 1, fcc = 0, bpp = 0, cubemap = false, size }) => {
    const buf = new ArrayBuffer(128 + size);
    const h = new Uint32Array(buf, 0, 32);
    h[3] = height; h[4] = width; h[7] = mips; h[20] = fcc ? 4 : 0; h[21] = fcc; h[22] = bpp; h[28] = cubemap ? 65024 : 0;
    const body = new Uint8Array(buf, 128);
    for (let i = 0; i < body.length; i++) body[i] = (i * 7 + 3) & 255;
    return buf;
};
const ddsCases = [];
for (const [w, h, mips] of [[8, 8, 4], [16, 8, 5], [5, 3, 3], [4, 4, 1], [1, 1, 1]]) {
    for (const fcc of Object.values(FCC)) {
        for (const cubemap of [false, true]) ddsCases.push({ width: w, height: h, mips, fcc, cubemap, size: 400000 });
    }
    for (const cubemap of [false, true]) {
        ddsCases.push({ width: w, height: h, mips, bpp: 32, cubemap, size: 400000 });
        ddsCases.push({ width: w, height: h, mips, bpp: 24, cubemap, size: 400000 });
    }
}
ddsCases.push({ width: 8, height: 8, mips: 0, fcc: FCC.DXT1, size: 4000 }, { width: 8, height: 8, fcc: 12345, size: 4000 });
for (const c of ddsCases) {
    for (const opts of [undefined, { minFilter: 1, mipmaps: false }]) {
        const data = dds(c);
        both(`dds ${JSON.stringify(c)}`, UpDds, DdsParser, (P) => {
            warnings.length = 0;
            const t = new P().open('x.dds', data, device(), opts);
            return { t: snap(t), w: warnings.slice() };
        });
        checks++;
    }
}
both('dds short', UpDds, DdsParser, (P) => new P().open('x.dds', new ArrayBuffer(64), device()));

// --- ktx
const GL = { 0x83F0: 8, 0x83F2: 16, 0x83F3: 16, 0x8D64: 8, 0x9274: 8, 0x9278: 16, 0x8C00: 8, 0x8C01: 8, 0x8C02: 8, 0x8C03: 8, 0x8051: 4, 0x8058: 4, 0x8C41: 4, 0x8C43: 4, 0x8C3A: 4, 0x881B: 8, 0x881A: 8, 0x1234: 4 };
const ktx = ({ glFormat, width = 8, height = 8, depth = 0, arrays = 0, faces = 1, mips = 1, kv = 0, imageSize = 32, magic = true }) => {
    const levels = Math.max(mips, 1);
    const n = 16 + kv / 4 + levels * (1 + faces * Math.ceil(imageSize / 4));
    const buf = new ArrayBuffer(n * 4);
    const u = new Uint32Array(buf);
    if (magic) { u[0] = 0x58544BAB; u[1] = 0xBB313120; u[2] = 0x0A1A0A0D; }
    u[3] = 0x04030201; u[7] = glFormat; u[9] = width; u[10] = height; u[11] = depth; u[12] = arrays; u[13] = faces; u[14] = mips; u[15] = kv;
    let o = 16 + kv / 4;
    for (let m = 0; m < levels; m++) {
        u[o++] = imageSize;
        for (let f = 0; f < faces; f++) for (let i = 0; i < Math.ceil(imageSize / 4); i++) u[o++] = (m * 977 + f * 131 + i * 17 + 5) | 0;
    }
    return buf;
};
const ktxCases = [];
for (const f of Object.keys(GL)) {
    const glFormat = +f;
    for (const [faces, mips, kv] of [[1, 1, 0], [1, 3, 8], [6, 1, 0], [6, 2, 16], [1, 0, 0]]) ktxCases.push({ glFormat, faces, mips, kv, imageSize: 32 });
}
ktxCases.push({ glFormat: 0x8058, depth: 2 }, { glFormat: 0x8058, arrays: 1 }, { glFormat: 0x8058, magic: false }, { glFormat: 0x8C3A, imageSize: 40, faces: 6, mips: 2 });
for (const c of ktxCases) {
    for (const opts of [undefined, { mipmaps: false }]) {
        const data = ktx(c);
        both(`ktx ${JSON.stringify(c)}`, UpKtx, KtxParser, (P) => {
            warnings.length = 0;
            const t = new P().open('x.ktx', data, device(), opts);
            return { t: snap(t), w: warnings.slice() };
        });
        checks++;
    }
}

// --- hdr
const header = (lines, res) => [...lines, '', res, ''].join('\n');
const text = (s) => Array.from(s, (c) => c.charCodeAt(0));
const rleHdr = (w, h, flipY, runs) => {
    const out = text(header(['#?RADIANCE', 'FORMAT=32-bit_rle_rgbe'], `${flipY ? '-Y' : '+Y'} ${h} +X ${w}`).slice(0, -1));
    for (let y = 0; y < h; y++) {
        out.push(2, 2, w >> 8, w & 255);
        for (let c = 0; c < 4; c++) {
            let x = 0;
            while (x < w) {
                const n = Math.min(runs ? 5 : 3, w - x);
                if ((x + c + y) % 2 && n > 1) { out.push(128 + n, (x * 3 + c + y) & 255); } else { out.push(n); for (let i = 0; i < n; i++) out.push((x + i + c * 40 + y * 9) & 255); }
                x += n;
            }
        }
    }
    return Uint8Array.from(out).buffer;
};
const flatHdr = (w, h, resText) => {
    const head = text(header(['#?RADIANCE', 'FORMAT=32-bit_rle_rgbe', 'EXPOSURE=1.0'], resText ?? `-Y ${h} +X ${w}`).slice(0, -1));
    const px = Array.from({ length: w * h * 4 }, (_, i) => (i * 13 + 1) & 127);
    return Uint8Array.from([...head, ...px]).buffer;
};
const hdrCases = [];
for (const flip of [false, true]) for (const [w, h] of [[8, 4], [20, 3], [33, 1], [300, 2]]) hdrCases.push(rleHdr(w, h, flip, w % 2 === 0));
for (const [w, h] of [[4, 4], [8, 2], [10, 3]]) hdrCases.push(flatHdr(w, h), flatHdr(w, h, `+Y ${h} +X ${w}`));
hdrCases.push(
    Uint8Array.from(text('#?XXXX\n\n')).buffer,
    Uint8Array.from(text('#?RADIANCE\nEXPOSURE=1\n\n-Y 1 +X 8\n')).buffer,
    Uint8Array.from(text('#?RADIANCE\nFORMAT=a\n\n-Y 1 +X\n')).buffer,
    Uint8Array.from(text('#?RADIANCE\nFORMAT=a=b\n\n-Y 1 +X 4\n')).buffer,
    Uint8Array.from(text('#?RADIANCE\nFORMAT=a\n\n-Y 1 +X 4\n')).buffer,
    Uint8Array.from(text('#?RADIANCE\nFORMAT=a\n\n-Y x +X y\n')).buffer,
    flatHdr(4, 4).slice(0, -2),
    (() => { const b = new Uint8Array(rleHdr(16, 2, false, true)); b[b.length - 40] = 200; return b.buffer; })(),
    (() => { const b = new Uint8Array(rleHdr(16, 2, false, true)); return b.slice(0, b.length - 5).buffer; })()
);
hdrCases.forEach((data, i) => {
    for (const opts of [undefined, { srgb: true, mipmaps: true, type: 'default' }]) {
        both(`hdr #${i}`, UpHdr, HdrParser, (P) => {
            warnings.length = 0;
            const t = new P().open('x.hdr', data, device(), opts);
            return { t: snap(t), w: warnings.slice() };
        });
        checks++;
    }
});

// --- hdr load sets the default type on the asset, then fetches through the handler
for (const [P, label] of [[UpHdr, 'upstream'], [HdrParser, 'ours']]) {
    const p = new P();
    const calls = [];
    p.handler = { fetch: (...a) => calls.push(a) };
    const asset = { data: {} };
    const cb = () => {};
    p.load('a.hdr', cb, asset);
    assert.equal(asset.data.type, 'rgbe', label);
    assert.deepEqual(calls[0].slice(0, 2), ['a.hdr', 'arraybuffer'], label);
    assert.equal(calls[0][2], cb);
    assert.equal(calls[0][3], asset);
    assert.equal(p.canParse({ ext: 'hdr' }), true);
    assert.equal(p.canParse({ ext: 'dds' }), false);
}

console.warn = origWarn; console.error = origError;
console.log(`texture-parsers differential: ${checks} checks equal`);
