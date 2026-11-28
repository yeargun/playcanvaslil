import { lil, upstream, surface, sequence, report, float, rand, int, same, pick } from './harness.mjs';
const { Quat: U } = await upstream('core/math/quat.js');
const { Vec3: UV } = await upstream('core/math/vec3.js');
const { Mat4: UM } = await upstream('core/math/mat4.js');
const { Quat: L, Vec3: LV, Mat4: LM } = lil;

surface(U, L, 'Quat');
const angle = () => rand() < 0.1 ? pick([0, 90, -90, 180, 360, 45]) : (rand() - 0.5) * 720;
const mk = () => {
  if (rand() < 0.5) { const a = [float(), float(), float(), float()]; return [new U(...a), new L(...a)]; }
  const e = [angle(), angle(), angle()];
  return [new U().setFromEulerAngles(...e), new L().setFromEulerAngles(...e)];
};
const other = (pairs) => pairs[int(pairs.length)];
let out = null; // Vec3 pair written by the last op, compared with the quaternion state
const vec = (unit) => {
  let a = [float(), float(), float()];
  if (unit) { const n = Math.hypot(...a) || 1; a = a.map((x) => x / n); }
  return [new UV(...a), new LV(...a)];
};
const outVec = () => { out = vec(false); return out; };
const v1 = (p) => { const [u, l] = other(p); return [[u], [l]]; };
const v2 = (p) => { const [u1, l1] = other(p), [u2, l2] = other(p); return [[u1, u2], [l1, l2]]; };
const none = () => [[], []];
const opt = (p) => rand() < 0.5 ? none() : v1(p);
const optOut = () => { if (rand() < 0.5) { out = null; return none(); } const [u, l] = outVec(); return [[u], [l]]; };
const mat = () => {
  const u = new UM(), l = new LM();
  if (rand() < 0.6) {
    const t = [float(), float(), float()], e = [angle(), angle(), angle()], s = [float(), float(), float()];
    if (rand() < 0.5) s.fill(1);
    u.setTRS(new UV(...t), new U().setFromEulerAngles(...e), new UV(...s));
    l.setTRS(new LV(...t), new L().setFromEulerAngles(...e), new LV(...s));
  } else {
    const d = Array.from({ length: 16 }, () => rand() < 0.1 ? 0 : float());
    u.set(d); l.set(d);
  }
  return [u, l];
};
sequence({
  name: 'Quat', steps: 30000, make: mk,
  state: (q) => { const o = out ? (q instanceof U ? out[0] : out[1]) : null; return [q.x, q.y, q.z, q.w, o && o.x, o && o.y, o && o.z]; },
  ops: {
    clone: none, conjugate: opt, copy: v1, dot: v1, equals: v1,
    equalsApprox: (p) => { const [u, l] = other(p); const e = rand() < 0.5 ? [] : [Math.abs(float())]; return [[u, ...e], [l, ...e]]; },
    getAxisAngle: () => { const [u, l] = outVec(); return [[u], [l]]; },
    getEulerAngles: optOut, invert: opt, length: none, lengthSq: none,
    lerp: (p) => { const [[a, b], [c, d]] = v2(p), s = float(); return [[a, b, s], [c, d, s]]; },
    mul: v1, mul2: v2,
    mulScalar: (p) => { const s = float(); if (rand() < 0.5) return [[s], [s]]; const [u, l] = other(p); return [[s, u], [s, l]]; },
    normalize: opt, set: () => { const a = [float(), float(), float(), float()]; return [a, a]; },
    setFromAxisAngle: () => { const [u, l] = vec(rand() < 0.7), a = angle(); return [[u, a], [l, a]]; },
    setFromEulerAngles: () => {
      const e = [angle(), angle(), angle()];
      if (rand() < 0.3) return [[new UV(...e)], [new LV(...e)]];
      return [e, e];
    },
    setFromMat4: () => { const [u, l] = mat(); return [[u], [l]]; },
    setFromDirections: () => {
      const [fu, fl] = vec(true);
      if (rand() < 0.2) return [[fu, new UV(-fu.x, -fu.y, -fu.z)], [fl, new LV(-fl.x, -fl.y, -fl.z)]];
      const [tu, tl] = vec(true);
      return [[fu, tu], [fl, tl]];
    },
    slerp: (p) => {
      const [a, c] = other(p), s = rand() < 0.2 ? float() : rand();
      let b, d;
      if (rand() < 0.3) { const e = (rand() - 0.5) * 1e-3; b = new U(a.x + e, a.y - e, a.z, a.w); d = new L(c.x + e, c.y - e, c.z, c.w); } else [b, d] = other(p);
      return [[a, b, s], [c, d, s]];
    },
    transformVector: () => {
      const [vu, vl] = vec(false);
      if (rand() < 0.5) { out = null; return [[vu], [vl]]; }
      const [u, l] = outVec(); return [[vu, u], [vl, l]];
    },
    fromArray: () => { const a = [float(), rand() < 0.2 ? undefined : float(), float(), null, float(), float()]; const o = int(3); return [[a, o], [a.slice(), o]]; },
    toString: none, toArray: () => rand() < 0.5 ? [[], []] : [[[9, 9], 1], [[9, 9], 1]],
  },
});
for (const args of [[], [1], [1, 2], [1, 2, 3], [1, 2, 3, 4], [[4, 5, 6, 7]], [[4, 5, 6]], [undefined, 2, 3, 4]]) {
  const u = new U(...args), l = new L(...args);
  same([u.x, u.y, u.z, u.w], [l.x, l.y, l.z, l.w], `new Quat(${JSON.stringify(args)})`);
}
report('quat');
