import { lil, upstream, surface, sequence, report, float, rand, int, same } from './harness.mjs';
const { Vec3: U } = await upstream('core/math/vec3.js');
const { math: um } = await upstream('core/math/math.js');
const { Vec3: L, math: lm } = lil;

surface(U, L, 'Vec3');
const mk = () => { const a = [float(), float(), float()]; return [new U(...a), new L(...a)]; };
const other = (pairs) => pairs[int(pairs.length)];
const v1 = (p) => { const [u, l] = other(p); return [[u], [l]]; };
const v2 = (p) => { const [u1, l1] = other(p), [u2, l2] = other(p); return [[u1, u2], [l1, l2]]; };
const s1 = () => { const s = float(); return [[s], [s]]; };
const none = () => [[], []];
const opt = (p) => rand() < 0.5 ? none() : v1(p);
sequence({
  name: 'Vec3', steps: 20000, make: mk, state: (v) => [v.x, v.y, v.z],
  ops: {
    add: v1, add2: v2, addScalar: s1, addScaled: (p) => { const [u, l] = other(p), s = float(); return [[u, s], [l, s]]; },
    clone: none, copy: v1, cross: v2, distance: v1, distanceSq: v1, div: v1, div2: v2, divScalar: s1, dot: v1,
    equals: v1, equalsApprox: (p) => { const [u, l] = other(p); const e = rand() < 0.5 ? [] : [Math.abs(float())]; return [[u, ...e], [l, ...e]]; },
    length: none, lengthSq: none, lerp: (p) => { const [[a, b], [c, d]] = v2(p), s = float(); return [[a, b, s], [c, d, s]]; },
    mul: v1, mul2: v2, mulScalar: s1, scale: s1, normalize: opt, floor: opt, ceil: opt, round: opt, min: v1, max: v1,
    project: v1, set: () => { const a = [float(), float(), float()]; return [a, a]; }, sub: v1, sub2: v2, subScalar: s1,
    fromArray: () => { const a = [float(), rand() < 0.2 ? undefined : float(), float(), null, float()]; const o = int(3); return [[a, o], [a.slice(), o]]; },
    toString: none, toArray: () => rand() < 0.5 ? [[], []] : [[[9, 9], 1], [[9, 9], 1]],
  },
});
// Constructor forms.
for (const args of [[], [1], [1, 2], [1, 2, 3], [[4, 5, 6]], [[4, 5]], [undefined, 2, 3]]) {
  const u = new U(...args), l = new L(...args);
  same([u.x, u.y, u.z], [l.x, l.y, l.z], `new Vec3(${JSON.stringify(args)})`);
}
// math object.
same(Object.keys(um).sort(), Object.keys(lm).sort(), 'math keys');
for (let i = 0; i < 20000; i++) {
  const k = ['clamp', 'lerp', 'lerpUnclamped', 'lerpAngle', 'random', 'smoothstep', 'smootherstep', 'roundUp', 'between',
    'isPowerOfTwo', 'nextPowerOfTwo', 'nearestPowerOfTwo', 'intToBytes24', 'intToBytes32', 'bytesToInt24', 'bytesToInt32'][int(16)];
  const ints = ['isPowerOfTwo', 'nextPowerOfTwo', 'intToBytes24', 'intToBytes32', 'bytesToInt24', 'bytesToInt32'].includes(k);
  const a = Array.from({ length: 4 }, () => ints ? (rand() < 0.5 ? int(1 << 30) * (rand() < 0.5 ? -1 : 1) : int(300)) : float());
  if (k === 'between') a[3] = rand() < 0.5;
  if (k === 'random') continue; // Math.random draws differ
  same(um[k](...a), lm[k](...a), `math.${k}(${a})`);
}
same([um.bytesToInt24([1, 2, 3]), um.bytesToInt32([255, 2, 3, 4])], [lm.bytesToInt24([1, 2, 3]), lm.bytesToInt32([255, 2, 3, 4])], 'bytesToInt array forms');
same([um.DEG_TO_RAD, um.RAD_TO_DEG], [lm.DEG_TO_RAD, lm.RAD_TO_DEG], 'math constants');
report('vec3 + math');
for (const k of Object.keys(um)) if (typeof um[k] === 'function') same([um[k].name, um[k].length], [lm[k].name, lm[k].length], `math.${k} name/length`);
report('math names');
