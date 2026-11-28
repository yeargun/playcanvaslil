import { lil, upstream, surface, report, float, rand, int, same } from './harness.mjs';
const { FloatPacking: UF } = await upstream('core/math/float-packing.js');
const { Kernel: UK } = await upstream('core/math/kernel.js');
const { FloatPacking: LF, Kernel: LK } = lil;

surface(UF, LF, 'FloatPacking');
surface(UK, LK, 'Kernel');
for (const [C, D, n] of [[UF, LF, 'float2Half'], [UF, LF, 'float2RGBA8'], [UK, LK, 'concentric']]) {
  same([C[n].length, C[n].name, Object.keys(C).length], [D[n].length, D[n].name, Object.keys(D).length], `${n} length/name`);
}
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const v = () => { const r = rand(); if (r < 0.4) { u32[0] = (rand() * 4294967296) >>> 0; return f32[0]; } if (r < 0.5) return 2 ** (-30 + int(20)) * (1 + rand() * 1e-3) * (rand() < 0.5 ? -1 : 1); return float(); };
for (let i = 0; i < 200000; i++) {
  const x = v();
  same(UF.float2Half(x), LF.float2Half(x), `float2Half(${x})`);
  const du = {}, dl = {};
  same(UF.float2RGBA8(x, du), LF.float2RGBA8(x, dl), `float2RGBA8(${x}) result`);
  same(du, dl, `float2RGBA8(${x})`);
}
for (const x of [0, -0, 2 ** -24, 2 ** -25, 2 ** -25 * 1.0000001, 65504, 65520, 65519, Infinity, -Infinity, NaN, 6.1e-5, '1', null, undefined]) {
  same(UF.float2Half(x), LF.float2Half(x), `float2Half(${x})`);
}
for (let r = 0; r <= 12; r++) for (const p of [0, 1, 3, 4, 7, 16, 0.5, 2.5]) {
  same(UK.concentric(r, p), LK.concentric(r, p), `concentric(${r}, ${p})`);
  same(UK.concentric(r + 0.5, p), LK.concentric(r + 0.5, p), `concentric(${r + 0.5}, ${p})`);
}
report('float-packing + kernel');
