import { lil, upstream, surface, sequence, report, float, rand, int, same } from './harness.mjs';
const { Vec4: U } = await upstream('core/math/vec4.js');
const { Vec4: L } = lil;

surface(U, L, 'Vec4');
const f4 = () => [float(), float(), float(), float()];
const mk = () => { const a = f4(); return [new U(...a), new L(...a)]; };
const other = (pairs) => pairs[int(pairs.length)];
const v1 = (p) => { const [u, l] = other(p); return [[u], [l]]; };
const v2 = (p) => { const [u1, l1] = other(p), [u2, l2] = other(p); return [[u1, u2], [l1, l2]]; };
const s1 = () => { const s = float(); return [[s], [s]]; };
const none = () => [[], []];
const opt = (p) => rand() < 0.5 ? none() : v1(p);
sequence({
  name: 'Vec4', steps: 20000, make: mk, state: (v) => [v.x, v.y, v.z, v.w],
  ops: {
    add: v1, add2: v2, addScalar: s1, addScaled: (p) => { const [u, l] = other(p), s = float(); return [[u, s], [l, s]]; },
    clone: none, copy: v1, div: v1, div2: v2, divScalar: s1, dot: v1,
    equals: v1, equalsApprox: (p) => { const [u, l] = other(p); const e = rand() < 0.5 ? [] : [Math.abs(float())]; return [[u, ...e], [l, ...e]]; },
    length: none, lengthSq: none, lerp: (p) => { const [[a, b], [c, d]] = v2(p), s = float(); return [[a, b, s], [c, d, s]]; },
    mul: v1, mul2: v2, mulScalar: s1, scale: s1, normalize: opt, floor: opt, ceil: opt, round: opt, min: v1, max: v1,
    set: () => { const a = f4(); return [a, a]; }, sub: v1, sub2: v2, subScalar: s1,
    fromArray: () => { const a = [float(), rand() < 0.2 ? undefined : float(), float(), null, float(), float()]; const o = int(3); return [[a, o], [a.slice(), o]]; },
    toString: none, toArray: () => rand() < 0.5 ? [[], []] : [[[9, 9], 1], [[9, 9], 1]],
  },
});
for (const args of [[], [1], [1, 2], [1, 2, 3], [1, 2, 3, 4], [[4, 5, 6, 7]], [[4, 5, 6]], [undefined, 2, 3, 4]]) {
  const u = new U(...args), l = new L(...args);
  same([u.x, u.y, u.z, u.w], [l.x, l.y, l.z, l.w], `new Vec4(${JSON.stringify(args)})`);
}
report('vec4');
