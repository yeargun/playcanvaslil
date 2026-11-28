import { lil, upstream, surface, report, float, rand, int, same, pick } from './harness.mjs';
const { Curve: UC } = await upstream('core/math/curve.js');
const { CurveSet: US } = await upstream('core/math/curve-set.js');
const UK = await upstream('core/math/constants.js');
const { Curve: LC, CurveSet: LS } = lil;

surface(UC, LC, 'Curve');
surface(US, LS, 'CurveSet');
const types = ['CURVE_LINEAR', 'CURVE_SMOOTHSTEP', 'CURVE_SPLINE', 'CURVE_STEP'];
same(types.map((k) => UK[k]), types.map((k) => lil[k]), 'curve constants');
same(Object.keys(UK).sort(), Object.keys(UK).filter((k) => k in lil).sort(), 'constants exported');

// Key times: sorted randoms with duplicates, specials and clustered times (tiny spans hit the recip/tangent guards).
const time = () => { const r = rand(); return r < 0.05 ? pick([0, 1, -0, 0.5, 1e-9, NaN, Infinity, -Infinity]) : r < 0.15 ? Math.round(rand() * 4) / 4 : r < 0.6 ? rand() : (rand() - 0.3) * 10; };
const keyData = () => { const n = int(9); const d = []; for (let i = 0; i < n; i++) d.push(time(), float()); if (rand() < 0.1) d.push(1); return d; };
const curveState = (c) => [c.keys.map((k) => [...k]), c.type, c.tension, c.length];
const setState = (s) => [s.curves.map(curveState), s.type, s.length];
const callBoth = (u, l, op, au, al, where) => {
  let ru, rl, eu, el;
  try { ru = u[op](...au); } catch (e) { eu = e; }
  try { rl = l[op](...al); } catch (e) { el = e; }
  if (eu || el) { same(eu?.constructor?.name + ':' + eu?.message, el?.constructor?.name + ':' + el?.message, where + ' throws'); return [undefined, undefined]; }
  if (ru === u) same(rl === l, true, where + ' returns this');
  else if (ru instanceof UC) same(curveState(ru), curveState(rl), where + ' result');
  else if (ru instanceof US) same(setState(ru), setState(rl), where + ' result');
  else if (ru instanceof Float32Array) same([rl instanceof Float32Array, ...ru], [true, ...rl], where + ' result');
  else same(ru, rl, where + ' result');
  return [ru, rl];
};

// Curves: every type, random keys, evaluated at random times (inside, outside, on knots).
for (let n = 0; n < 4000; n++) {
  const d = keyData();
  const u = new UC(d), l = new LC(d.slice());
  const where = `Curve#${n}`;
  same(curveState(u), curveState(l), where + ' new');
  const type = pick(types);
  u.type = l.type = UK[type];
  if (rand() < 0.3) u.tension = l.tension = float();
  for (let s = 0; s < 25; s++) {
    const op = pick(['value', 'value', 'value', 'value', 'add', 'remove', 'get', 'closest', 'quantize', 'quantizeClamped', 'sort', 'clone', 'clear', 'type', 'keyedit']);
    if (op === 'type') { u.type = l.type = UK[pick(types)]; continue; }
    if (op === 'keyedit') { if (u.keys.length) { const i = int(u.keys.length), v = time(); u.keys[i][0] = l.keys[i][0] = v; } continue; }
    let a;
    if (op === 'value' || op === 'closest') {
      const ks = u.keys; a = [rand() < 0.3 && ks.length ? ks[int(ks.length)][0] : time()];
    } else if (op === 'add') a = [time(), float()];
    else if (op === 'remove' || op === 'get') a = [int(u.keys.length + 3) - 1];
    else if (op === 'quantize') a = [pick([0, 1, 2, 3, 7, 16, 2.5])];
    else if (op === 'quantizeClamped') a = [pick([2, 5, 16]), float(), float()];
    else if (op === 'clear' && rand() < 0.8) continue;
    else a = [];
    const [ru, rl] = callBoth(u, l, op, a, a, `${where} ${type} ${op}(${a})`);
    if (op === 'add' || op === 'get' || op === 'closest' || op === 'remove') {
      // Key identity: the returned key is (or is not) in keys, the same for both.
      same(u.keys.indexOf(ru), l.keys.indexOf(rl), `${where} ${op} key identity`);
    }
    same(curveState(u), curveState(l), `${where} ${op} state`);
  }
  // Dense evaluation sweep (exercises the cached evaluator through quantize).
  callBoth(u, l, 'quantize', [64], [64], where + ' sweep');
}

// Curve constructor forms.
for (const d of [undefined, null, [], [1], [1, 2], [3, 4, 1, 2], [1, 2, 3], 0, 5, 'ab', new Float32Array([0, 1, 1, 0])]) {
  same(curveState(new UC(d)), curveState(new LC(d)), `new Curve(${JSON.stringify(d)})`);
}

// CurveSets.
const setArgs = () => {
  const r = int(5);
  if (r === 0) return [];
  if (r === 1) return [int(4)];
  if (r === 2) return [Array.from({ length: int(4) }, keyData)];
  return Array.from({ length: 2 + int(3) }, keyData);
};
for (let n = 0; n < 2000; n++) {
  const args = setArgs();
  const u = new US(...args), l = new LS(...structuredClone(args));
  const where = `CurveSet#${n}`;
  same(setState(u), setState(l), where + ' new');
  for (let s = 0; s < 20; s++) {
    const op = pick(['value', 'value', 'value', 'add', 'remove', 'removeCurve', 'get', 'clearKeys', 'clear', 'clone', 'quantize', 'quantizeClamped', 'type', 'curveType']);
    if (op === 'type') { const t = UK[pick(types)]; u.type = t; l.type = t; same(setState(u), setState(l), where + ' set type'); continue; }
    if (op === 'curveType') { if (u.curves.length) { const i = int(u.curves.length), t = UK[pick(types)]; u.curves[i].type = l.curves[i].type = t; } continue; }
    if (op === 'removeCurve') {
      if (!u.curves.length) continue;
      const i = int(u.curves.length);
      const [ru, rl] = callBoth(u, l, 'remove', [u.curves[i]], [l.curves[i]], `${where} remove(curve)`);
      same([u.curves.includes(ru), ru === null], [l.curves.includes(rl), rl === null], `${where} remove(curve) identity`);
      continue;
    }
    let au, al;
    if (op === 'value') { const t = time(); if (rand() < 0.5) { au = [t]; al = [t]; } else { au = [t, [7, 7, 7, 7, 7]]; al = [t, [7, 7, 7, 7, 7]]; } }
    else if (op === 'add') { const d = rand() < 0.2 ? undefined : keyData(); au = [d]; al = [d && d.slice()]; }
    else if (op === 'remove') { const i = pick([-1, 0, 1, 2, 5, 0.5, NaN]); au = [i]; al = [i]; }
    else if (op === 'get') { const i = int(u.curves.length + 2); au = [i]; al = [i]; }
    else if (op === 'quantize') { const p = pick([0, 2, 3, 8]); au = [p]; al = [p]; }
    else if (op === 'quantizeClamped') { const a = [pick([2, 5]), float(), float()]; au = a; al = a; }
    else if (op === 'clear' && rand() < 0.8) continue;
    else { au = []; al = []; }
    const [ru, rl] = callBoth(u, l, op, au, al, `${where} ${op}`);
    if (op === 'get' && ru) same(u.curves.indexOf(ru), l.curves.indexOf(rl), `${where} get identity`);
    same(setState(u), setState(l), `${where} ${op} state`);
  }
}
report('curve + curve-set');
