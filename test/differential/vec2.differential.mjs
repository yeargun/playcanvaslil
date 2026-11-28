import { lil, upstream, surface, sequence, report, float, rand, int, same } from './harness.mjs';
const { Vec2: U } = await upstream('core/math/vec2.js');
const { Vec2: L } = lil;

surface(U, L, 'Vec2');
const mk = () => { const a = [float(), float()]; return [new U(...a), new L(...a)]; };
const other = (pairs) => pairs[int(pairs.length)];
const v1 = (p) => { const [u, l] = other(p); return [[u], [l]]; };
const v2 = (p) => { const [u1, l1] = other(p), [u2, l2] = other(p); return [[u1, u2], [l1, l2]]; };
const s1 = () => { const s = float(); return [[s], [s]]; };
const none = () => [[], []];
const opt = (p) => rand() < 0.5 ? none() : v1(p);
sequence({
  name: 'Vec2', steps: 20000, make: mk, state: (v) => [v.x, v.y],
  ops: {
    add: v1, add2: v2, addScalar: s1, addScaled: (p) => { const [u, l] = other(p), s = float(); return [[u, s], [l, s]]; },
    clone: none, copy: v1, cross: v1, distance: v1, distanceSq: v1, div: v1, div2: v2, divScalar: s1, dot: v1,
    equals: v1, equalsApprox: (p) => { const [u, l] = other(p); const e = rand() < 0.5 ? [] : [Math.abs(float())]; return [[u, ...e], [l, ...e]]; },
    length: none, lengthSq: none, lerp: (p) => { const [[a, b], [c, d]] = v2(p), s = float(); return [[a, b, s], [c, d, s]]; },
    mul: v1, mul2: v2, mulScalar: s1, scale: s1, normalize: opt, rotate: s1, angle: none, angleTo: v1,
    floor: opt, ceil: opt, round: opt, min: v1, max: v1,
    set: () => { const a = [float(), float()]; return [a, a]; }, sub: v1, sub2: v2, subScalar: s1,
    fromArray: () => { const a = [float(), rand() < 0.2 ? undefined : float(), null, float()]; const o = int(3); return [[a, o], [a.slice(), o]]; },
    toString: none, toArray: () => rand() < 0.5 ? [[], []] : [[[9, 9], 1], [[9, 9], 1]],
  },
});
for (let i = 0; i < 5000; i++) {
  const a = [float(), float(), float(), float()];
  same(U.angleRad(new U(a[0], a[1]), new U(a[2], a[3])), L.angleRad(new L(a[0], a[1]), new L(a[2], a[3])), `Vec2.angleRad(${a})`);
}
for (const args of [[], [1], [1, 2], [[4, 5]], [[4, 5, 6]], [undefined, 2]]) {
  const u = new U(...args), l = new L(...args);
  same([u.x, u.y], [l.x, l.y], `new Vec2(${JSON.stringify(args)})`);
}
report('vec2');
