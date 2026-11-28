import { lil, upstream, surface, sequence, report, float, rand, int, same, pick } from './harness.mjs';
const { Mat3: U } = await upstream('core/math/mat3.js');
const { Mat4: UM } = await upstream('core/math/mat4.js');
const { Quat: UQ } = await upstream('core/math/quat.js');
const { Vec3: UV } = await upstream('core/math/vec3.js');
const { Mat3: L, Mat4: LM, Quat: LQ, Vec3: LV } = lil;

surface(U, L, 'Mat3');
const angle = () => rand() < 0.1 ? pick([0, 90, -90, 180, 360, 45]) : (rand() - 0.5) * 720;
const arr = (n) => Array.from({ length: n }, () => rand() < 0.15 ? 0 : float());
const mk = () => {
  const u = new U(), l = new L();
  if (rand() < 0.7) { const d = arr(9); u.set(d); l.set(d); }
  return [u, l];
};
const mat4 = () => {
  const u = new UM(), l = new LM();
  if (rand() < 0.5) { const e = [angle(), angle(), angle()]; u.setFromEulerAngles(...e); l.setFromEulerAngles(...e); }
  else { const d = arr(16); u.set(d); l.set(d); }
  return [u, l];
};
const other = (pairs) => pairs[int(pairs.length)];
let out = null;
const vec = () => { const a = [float(), float(), float()]; return [new UV(...a), new LV(...a)]; };
const v1 = (p) => { const [u, l] = other(p); return [[u], [l]]; };
const none = () => [[], []];
const opt = (p) => rand() < 0.5 ? none() : v1(p);
const optOut = () => { if (rand() < 0.5) { out = null; return none(); } out = vec(); return [[out[0]], [out[1]]]; };
sequence({
  name: 'Mat3', steps: 30000, make: mk,
  state: (m) => { const o = out ? (m instanceof U ? out[0] : out[1]) : null; return [...m.data, o && o.x, o && o.y, o && o.z]; },
  ops: {
    clone: none, copy: v1, set: () => { const d = arr(9); return [[d], [d.slice()]]; },
    getX: optOut, getY: optOut, getZ: optOut, equals: v1, isIdentity: none, setIdentity: none, toString: none,
    transpose: opt, setFromMat4: () => { const [u, l] = mat4(); return [[u], [l]]; },
    setFromQuat: () => {
      if (rand() < 0.5) { const e = [angle(), angle(), angle()]; return [[new UQ().setFromEulerAngles(...e)], [new LQ().setFromEulerAngles(...e)]]; }
      const a = [float(), float(), float(), float()]; return [[new UQ(...a)], [new LQ(...a)]];
    },
    invertMat4: () => { const [u, l] = mat4(); return [[u], [l]]; },
    transformVector: () => {
      const [vu, vl] = vec();
      if (rand() < 0.5) { out = null; return [[vu], [vl]]; }
      out = vec(); return [[vu, out[0]], [vl, out[1]]];
    },
  },
});
same(Object.keys(new U()), Object.keys(new L()), 'Mat3 own keys');
same(U.ZERO.toString(), L.ZERO.toString(), 'Mat3.ZERO');
report('mat3');
