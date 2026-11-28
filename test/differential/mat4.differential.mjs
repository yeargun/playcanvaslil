import { lil, upstream, surface, sequence, report, float, rand, int, same, pick } from './harness.mjs';
const { Mat4: U } = await upstream('core/math/mat4.js');
const { Quat: UQ } = await upstream('core/math/quat.js');
const { Vec2: UV2 } = await upstream('core/math/vec2.js');
const { Vec3: UV } = await upstream('core/math/vec3.js');
const { Vec4: UV4 } = await upstream('core/math/vec4.js');
const { Mat4: L, Quat: LQ, Vec2: LV2, Vec3: LV, Vec4: LV4 } = lil;

surface(U, L, 'Mat4');
const angle = () => rand() < 0.1 ? pick([0, 90, -90, 180, 360, 45]) : (rand() - 0.5) * 720;
const f3 = () => [float(), float(), float()];
const trs = (u, l) => {
  const t = f3(), e = [angle(), angle(), angle()], s = rand() < 0.4 ? [1, 1, 1] : f3();
  u.setTRS(new UV(...t), new UQ().setFromEulerAngles(...e), new UV(...s));
  l.setTRS(new LV(...t), new LQ().setFromEulerAngles(...e), new LV(...s));
};
const mk = () => {
  const u = new U(), l = new L();
  const r = rand();
  if (r < 0.5) trs(u, l);
  else if (r < 0.8) { const d = Array.from({ length: 16 }, () => rand() < 0.15 ? 0 : float()); u.set(d); l.set(d); }
  return [u, l];
};
const other = (pairs) => pairs[int(pairs.length)];
let out = null;
const vec = (k = 3) => {
  const a = Array.from({ length: k }, float);
  return k === 3 ? [new UV(...a), new LV(...a)] : [new UV4(...a), new LV4(...a)];
};
const outVec = (k) => { out = vec(k); return out; };
const v1 = (p) => { const [u, l] = other(p); return [[u], [l]]; };
const v2 = (p) => { const [u1, l1] = other(p), [u2, l2] = other(p); return [[u1, u2], [l1, l2]]; };
const none = () => [[], []];
const opt = (p) => rand() < 0.5 ? none() : v1(p);
const optOut = () => { if (rand() < 0.5) { out = null; return none(); } const [u, l] = outVec(3); return [[u], [l]]; };
const fl = (n) => () => { const a = Array.from({ length: n }, float); return [a, a]; };
const xform = (k) => () => {
  const [vu, vl] = vec(k);
  if (rand() < 0.5) { out = null; return [[vu], [vl]]; }
  const [u, l] = outVec(k); return [[vu, u], [vl, l]];
};
sequence({
  name: 'Mat4', steps: 30000, make: mk,
  state: (m) => { const o = out ? (m instanceof U ? out[0] : out[1]) : null; return [...m.data, o && o.x, o && o.y, o && o.z, o && o.w, m.scaleSign]; },
  ops: {
    add2: v2, add: v1, clone: none, copy: v1, equals: v1, isIdentity: none, mul2: v2, mulAffine2: v2, mul: v1,
    transformPoint: xform(3), transformVector: xform(3), transformVec4: xform(4),
    setLookAt: () => { const [a, b] = vec(), [c, d] = vec(), [e, f] = rand() < 0.5 ? [new UV(0, 1, 0), new LV(0, 1, 0)] : vec(); return [[a, c, e], [b, d, f]]; },
    setFrustum: fl(6),
    setPerspective: () => { const a = [angle(), float(), float(), float(), pick([true, false, undefined, 0, 1])]; return [a, a]; },
    setOrtho: fl(6),
    setFromAxisAngle: () => { const [u, l] = vec(), a = angle(); return [[u, a], [l, a]]; },
    setTranslate: fl(3), setScale: fl(3), setViewport: fl(4),
    setReflection: () => { const [u, l] = vec(), d = float(); return [[u, d], [l, d]]; },
    invert: opt,
    set: () => { const d = Array.from({ length: 16 }, () => rand() < 0.15 ? 0 : float()); return [[d], [d.slice()]]; },
    setIdentity: none,
    setTRS: () => {
      const t = f3(), e = [angle(), angle(), angle()], s = f3();
      return [[new UV(...t), new UQ().setFromEulerAngles(...e), new UV(...s)], [new LV(...t), new LQ().setFromEulerAngles(...e), new LV(...s)]];
    },
    transpose: opt, getTranslation: optOut, getX: optOut, getY: optOut, getZ: optOut, getScale: optOut,
    setFromEulerAngles: () => { const e = [angle(), angle(), angle()]; return [e, e]; },
    getEulerAngles: optOut, toString: none,
  },
});
// Static helper.
for (let i = 0; i < 3000; i++) {
  const a = [angle(), float(), float(), pick([true, false, undefined, 1])];
  const hu = new UV2(), hl = new LV2();
  same(U._getPerspectiveHalfSize(hu, ...a), L._getPerspectiveHalfSize(hl, ...a), '_getPerspectiveHalfSize result');
  same([hu.x, hu.y], [hl.x, hl.y], `_getPerspectiveHalfSize(${a})`);
}
same(Object.keys(new U()), Object.keys(new L()), 'Mat4 own keys');
same(new U().data instanceof Float32Array, new L().data instanceof Float32Array, 'Mat4 data Float32Array');
same(U.ZERO.toString(), L.ZERO.toString(), 'Mat4.ZERO');
report('mat4');
